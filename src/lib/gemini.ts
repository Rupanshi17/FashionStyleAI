import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  throw new Error('Please provide a valid uploaded image.');
}

function getFriendlyGeminiError(error: unknown, isImageModel = false): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message: isImageModel
        ? 'Studio image generation requires a billing-enabled Gemini API key or has reached its current quota. Open Settings > Secrets to select a paid API key.'
        : 'AI quota reached. Please try again shortly or check your API key in Settings > Secrets.',
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return {
      status: 403,
      message:
        'Gemini API access was declined. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: isImageModel
      ? 'Could not render the studio try-on image right now. Please try again with a clear garment photograph.'
      : 'The styling service encountered an error. Please try again.',
  };
}

export async function analyzeGarmentImage(imageDataUrl: string) {
  const { mimeType, data } = stripDataUrlPrefix(imageDataUrl);
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data,
        },
        {
          type: 'text',
          text:
            'Inspect this clothing or fashion accessory photo and classify it accurately for a personal digital wardrobe. Pick category strictly from: Tops, Bottoms, Dresses, Outerwear, Footwear, Accessories. Pick season strictly from: All Season, Spring/Summer, Fall/Winter, Transitional. Provide a concise editorial name (2-5 words).',
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            category: {
              type: 'string',
              enum: ['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessories'],
            },
            color: { type: 'string' },
            secondaryColor: { type: 'string' },
            pattern: { type: 'string' },
            style: { type: 'string' },
            season: {
              type: 'string',
              enum: ['All Season', 'Spring/Summer', 'Fall/Winter', 'Transitional'],
            },
            notes: { type: 'string' },
          },
          required: ['name', 'category', 'color', 'pattern', 'style', 'season'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty response from garment analyzer');
    return JSON.parse(raw) as {
      name: string;
      category: string;
      color: string;
      secondaryColor?: string;
      pattern: string;
      style: string;
      season: string;
      notes?: string;
    };
  } catch (error) {
    console.error('Gemini garment analysis error:', error);
    const mapped = getFriendlyGeminiError(error);
    const err = new Error(mapped.message) as Error & { status?: number };
    err.status = mapped.status;
    throw err;
  }
}

export async function generateOutfitsFromWardrobe(params: {
  items: Array<{
    id: number;
    name: string;
    category: string;
    color: string;
    pattern: string;
    style: string;
    season: string;
  }>;
  occasion: string;
  season: string;
  weatherSummary?: string;
  preferences: {
    colors: string[];
    styles: string[];
  };
  count: number;
}) {
  const validIds = new Set(params.items.map((item) => item.id));
  const catalogJson = JSON.stringify(params.items);

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a refined personal fashion stylist. Build cohesive, wearable outfits using ONLY item IDs explicitly present in the provided wardrobe JSON. Never invent item IDs. Coordinate color temperature, silhouette proportions, fabric balance, and weather appropriateness. Each outfit should have 2 to 4 items (e.g., Dress + Footwear + Outerwear/Accessory, or Top + Bottom + Footwear + Outerwear).',
      input: `Generate ${params.count} distinct outfit combinations for occasion "${params.occasion}" and season "${params.season}".
Weather context: ${params.weatherSummary || 'Mild'}
Preferred colors: ${params.preferences.colors.join(', ')}
Preferred styles: ${params.preferences.styles.join(', ')}
Available wardrobe items: ${catalogJson}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              occasion: { type: 'string' },
              season: { type: 'string' },
              colorHarmony: { type: 'string' },
              rationale: { type: 'string' },
              itemIds: {
                type: 'array',
                items: { type: 'integer' },
              },
            },
            required: ['name', 'occasion', 'season', 'colorHarmony', 'rationale', 'itemIds'],
          },
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('No outfits returned by stylist.');
    const parsed = JSON.parse(raw) as Array<{
      name: string;
      occasion: string;
      season: string;
      colorHarmony: string;
      rationale: string;
      itemIds: number[];
    }>;

    // Strictly sanitize item IDs so only real owned wardrobe items remain
    return parsed
      .map((outfit) => ({
        ...outfit,
        itemIds: [...new Set((outfit.itemIds || []).filter((id) => validIds.has(id)))],
      }))
      .filter((outfit) => outfit.itemIds.length > 0);
  } catch (error) {
    console.error('Gemini outfit generation error:', error);
    const mapped = getFriendlyGeminiError(error);
    const err = new Error(mapped.message) as Error & { status?: number };
    err.status = mapped.status;
    throw err;
  }
}

export async function generateVirtualTryOn(params: {
  garmentImageDataUrl: string;
  garmentName: string;
  garmentCategory: string;
  modelPreset: string;
  stylingNotes?: string;
}) {
  const { mimeType, data } = stripDataUrlPrefix(params.garmentImageDataUrl);

  const modelDescriptions: Record<string, string> = {
    'Studio Classic':
      'an elegant poised female fashion model with sleek low bun and natural soft makeup, standing relaxed full-length facing the camera',
    'Minimalist Editorial':
      'a confident contemporary editorial fashion model with understated styling and relaxed three-quarter studio posture, full-length framing',
    'Menswear Studio':
      'a refined male fashion model with clean minimalist grooming standing naturally full-length facing the camera',
    'Curved Silhouette':
      'a radiant curvy female fashion model standing confidently full-length with natural relaxed posture',
  };

  const presetDescription = modelDescriptions[params.modelPreset] || modelDescriptions['Studio Classic'];
  const pairingHint =
    params.garmentCategory === 'Dresses'
      ? 'styled with delicate minimalist neutral heels'
      : params.garmentCategory === 'Tops'
        ? 'paired with tailored charcoal wide-leg trousers and understated leather loafers'
        : params.garmentCategory === 'Bottoms'
          ? 'paired with a crisp ivory minimalist knit top and subtle leather footwear'
          : params.garmentCategory === 'Outerwear'
            ? 'layered over a sleek monochromatic ivory knit and tailored trousers'
            : params.garmentCategory === 'Footwear'
              ? 'worn with cropped tailored dark trousers to showcase the footwear clearly'
              : 'styled naturally with minimalist monochrome attire to highlight the accessory';

  const prompt = `Create a photorealistic, high-fashion studio virtual try-on photograph of ${presetDescription}, wearing the exact garment shown in the reference photo ("${params.garmentName}", ${params.garmentCategory}), ${pairingHint}. Preserve the garment's exact color, fabric texture, cut, neckline, pattern, sleeves, and drape faithfully. Set inside a clean, bright, seamless warm alabaster-gray cyclorama photography studio (#ECEAE9) with soft diffused overhead commercial lighting, gentle natural shadow under the feet, zero props, zero text, zero watermarks, full-length lookbook framing with balanced headroom.${params.stylingNotes ? ` Additional direction: ${params.stylingNotes}.` : ''}`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      response_format: {
        type: 'image',
        aspect_ratio: '3:4',
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      throw new Error('Image model returned no image output.');
    }
    return `data:${img.mime_type || 'image/png'};base64,${img.data}`;
  } catch (error) {
    console.error('Gemini virtual try-on error:', error);
    const mapped = getFriendlyGeminiError(error, true);
    const err = new Error(mapped.message) as Error & { status?: number };
    err.status = mapped.status;
    throw err;
  }
}

export async function generateStudioStylingBrief(params: {
  garmentImageDataUrl: string;
  garmentName: string;
  garmentCategory: string;
  modelPreset: string;
  stylingNotes?: string;
}) {
  const { mimeType, data } = stripDataUrlPrefix(params.garmentImageDataUrl);
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data,
        },
        {
          type: 'text',
          text: `You are a luxury fashion art director reviewing "${params.garmentName}" (${params.garmentCategory}) for a clean studio virtual try-on featuring the "${params.modelPreset}" model preset.${params.stylingNotes ? ` Direction: ${params.stylingNotes}.` : ''} Return a structured studio styling brief examining the actual garment in the image: describe its silhouette & fabric drape, how to style it head-to-toe for a clean editorial look, color palette pairings, best occasions, and care/fit notes.`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            silhouetteSummary: { type: 'string' },
            fabricAndDrape: { type: 'string' },
            studioPairing: {
              type: 'array',
              items: { type: 'string' },
            },
            colorHarmony: {
              type: 'array',
              items: { type: 'string' },
            },
            bestOccasions: {
              type: 'array',
              items: { type: 'string' },
            },
            fitAndCareTip: { type: 'string' },
          },
          required: [
            'silhouetteSummary',
            'fabricAndDrape',
            'studioPairing',
            'colorHarmony',
            'bestOccasions',
            'fitAndCareTip',
          ],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty styling brief returned.');
    return JSON.parse(raw) as {
      silhouetteSummary: string;
      fabricAndDrape: string;
      studioPairing: string[];
      colorHarmony: string[];
      bestOccasions: string[];
      fitAndCareTip: string;
    };
  } catch (error) {
    console.error('Gemini studio styling brief error:', error);
    const mapped = getFriendlyGeminiError(error);
    const err = new Error(mapped.message) as Error & { status?: number };
    err.status = mapped.status;
    throw err;
  }
}

export async function runStylistChat(params: {
  history: Array<{ role: string; content: string }>;
  userMessage: string;
  wardrobeSummary: string;
  profileSummary: string;
  weatherSummary?: string;
}) {
  const inputTurns = [
    ...params.history.slice(-10).map((msg) => ({
      type: msg.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
      content: [{ type: 'text' as const, text: msg.content }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: params.userMessage }],
    },
  ];

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are StyleAI, a warm, knowledgeable, minimalist personal fashion stylist. Reference ONLY items that appear in the user's actual wardrobe when suggesting specific combinations from their closet. Give clear, concise, practical styling guidance on color harmony, silhouette, occasion dressing, care/laundry swaps, and smart mindful purchases. Keep responses structured and easy to scan without markdown clutter.
User Profile: ${params.profileSummary}
Current Weather: ${params.weatherSummary || 'Not specified'}
User Wardrobe: ${params.wardrobeSummary}`,
      input: inputTurns,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    return interaction.output_text?.trim() || 'I would love to help style that. Tell me a bit more about your occasion.';
  } catch (error) {
    console.error('Gemini stylist chat error:', error);
    const mapped = getFriendlyGeminiError(error);
    const err = new Error(mapped.message) as Error & { status?: number };
    err.status = mapped.status;
    throw err;
  }
}

export async function analyzeShoppingGaps(params: {
  wardrobeSummary: string;
  preferredStyles: string[];
  preferredColors: string[];
  budgetMonthly: number;
  occasionFocus: string[];
}) {
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a mindful, anti-overconsumption fashion advisor. Examine the user wardrobe and suggest only 3 high-leverage missing staple pieces that pair with multiple existing garments and fit inside their stated monthly budget. Do not fabricate store prices or fake affiliate codes; give realistic budget ranges and concise search queries.',
      input: `Wardrobe inventory: ${params.wardrobeSummary}
Preferred styles: ${params.preferredStyles.join(', ')}
Preferred colors: ${params.preferredColors.join(', ')}
Occasions: ${params.occasionFocus.join(', ')}
Monthly budget: $${params.budgetMonthly} USD`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string' },
              colorRecommendation: { type: 'string' },
              whyItUnlocksWardrobe: { type: 'string' },
              estimatedBudgetRange: { type: 'string' },
              searchQuery: { type: 'string' },
            },
            required: [
              'title',
              'category',
              'colorRecommendation',
              'whyItUnlocksWardrobe',
              'estimatedBudgetRange',
              'searchQuery',
            ],
          },
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{
      title: string;
      category: string;
      colorRecommendation: string;
      whyItUnlocksWardrobe: string;
      estimatedBudgetRange: string;
      searchQuery: string;
    }>;

    return parsed.map((item) => ({
      ...item,
      retailerLinks: [
        {
          label: 'COS',
          url: `https://www.cos.com/en/search.html?q=${encodeURIComponent(item.searchQuery)}`,
        },
        {
          label: 'Uniqlo',
          url: `https://www.uniqlo.com/us/en/search?q=${encodeURIComponent(item.searchQuery)}`,
        },
        {
          label: 'Shop Search',
          url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(item.searchQuery)}`,
        },
      ],
    }));
  } catch (error) {
    console.error('Gemini shopping gap error:', error);
    const mapped = getFriendlyGeminiError(error);
    const err = new Error(mapped.message) as Error & { status?: number };
    err.status = mapped.status;
    throw err;
  }
}
