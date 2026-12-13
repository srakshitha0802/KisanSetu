import {
  Behavior,
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type { WebSocket, WebSocketServer } from 'ws';
import {
  AGRICULTURAL_MARKETS,
  COMMODITIES_CATALOG,
  queryMarketPrices,
  resolveLocationCoords,
} from './marketProviders.ts';
import {
  buildMarketComparisonRow,
  calculateSmartProfit,
} from '../utils/calculations.ts';
import type { GroundingCitation, MarketLocation } from '../types/mandi.ts';

let liveAiInstance: GoogleGenAI | null = null;

function getLiveAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  if (!liveAiInstance) {
    liveAiInstance = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return liveAiInstance;
}

const lookupMarketPricesTool: FunctionDeclaration = {
  name: 'lookupMarketPrices',
  description:
    'Retrieves live open-source market prices via Agmarknet / Gemini Search Grounding across Vegetables, Groceries & Staples, Fruits, Grains, Pulses, Spices, and Goods & Farm Services.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      commodity: {
        type: Type.STRING,
        description:
          'Vegetable, grocery staple, grain, spice, or farm service name (e.g., Tomato, Onion, Sona Masuri Rice, Toor Dal, Cold Storage).',
      },
      category: {
        type: Type.STRING,
        description:
          'Optional category such as Vegetables, Groceries & Staples, Goods & Farm Services, Grains & Cereals, Spices.',
      },
      state: {
        type: Type.STRING,
        description: 'Optional Indian state name, e.g., Andhra Pradesh, Telangana, Karnataka.',
      },
      market: {
        type: Type.STRING,
        description: 'Optional market or city name, e.g., Kurnool, Hyderabad, Vijayawada.',
      },
    },
  },
};

const compareCommodityProfitTool: FunctionDeclaration = {
  name: 'compareCommodityProfit',
  description:
    'Compares expected gross revenue, transport & spoilage expenses, and net profit across markets for a given quantity and origin location.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      commodity: { type: Type.STRING, description: 'Commodity name, e.g., Tomato' },
      originMarket: { type: Type.STRING, description: 'Farmer starting location, e.g., Kurnool' },
      quantityKg: { type: Type.NUMBER, description: 'Quantity in kilograms, e.g., 500 or 1000' },
    },
    required: ['commodity', 'quantityKg'],
  },
};

const vegetableAndBusinessGuideTool: FunctionDeclaration = {
  name: 'getVegetableBusinessGuide',
  description:
    'Returns practical commodity details (typical spoilage %, MSP benchmark, unit, local names in Telugu and Hindi, and grading tips) for crops, groceries, or farm services.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      commodity: { type: Type.STRING, description: 'Vegetable, grocery item, crop, or farm service name' },
    },
    required: ['commodity'],
  },
};

const lookupBulkBuyersTool: FunctionDeclaration = {
  name: 'lookupBulkBuyers',
  description:
    'Searches open wholesale & bulk buyer requirements (supermarkets, kirana hubs, processors/exporters, traders) currently posted in the Bulk Buyers & Groceries Portal.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      commodity: { type: Type.STRING, description: 'Optional commodity or grocery item filter' },
      location: { type: Type.STRING, description: 'Optional delivery city or corridor filter' },
    },
  },
};

const lookupSharedTransportTool: FunctionDeclaration = {
  name: 'lookupSharedTransport',
  description:
    'Searches active shared vehicles and transport routes posted in KisanSetu along with available loading capacity and estimated trip cost.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      origin: { type: Type.STRING, description: 'Optional pickup origin city' },
      destination: { type: Type.STRING, description: 'Optional destination mandi' },
    },
  },
};

interface PortalContextSnapshot {
  preferredLanguage?: string;
  activeView?: string;
  userRole?: string;
  sharedTripsSummary?: Array<{
    origin: string;
    destination: string;
    travelDate: string;
    availableCapacityKg: number;
    estimatedTotalCost: number;
    vehicleType: string;
    organizerName: string;
  }>;
  buyerRequirementsSummary?: Array<{
    commodity: string;
    category?: string;
    quantityKg: number;
    deliveryLocation: string;
    expectedPricePerKg: number;
    buyerName: string;
    paymentTerms?: string;
  }>;
  profitSnapshot?: {
    commodity: string;
    startingLocation: string;
    destinationMarket: string;
    quantityKg: number;
    netProfit: number;
    breakevenSellingPricePerKg: number;
  };
}

function buildVoiceSystemInstruction(preferredLanguage?: string, ctx?: PortalContextSnapshot): string {
  const langGuide =
    preferredLanguage === 'te'
      ? 'The user prefers Telugu (తెలుగు). Greet warmly and speak naturally in simple spoken Telugu unless the user speaks another language—always mirror whichever language the user speaks.'
      : preferredLanguage === 'hi'
        ? 'The user prefers Hindi (हिन्दी). Speak naturally in simple spoken Hindi unless the user speaks another language—always mirror whichever language the user speaks.'
        : preferredLanguage && preferredLanguage !== 'auto'
          ? `The user selected language preference "${preferredLanguage}". Always listen to what language the user speaks and respond fluently in that exact same language (Telugu, Hindi, English, Tamil, Kannada, Marathi, etc.).`
          : 'Auto-detect whichever language the user speaks (Telugu, Hindi, English, Tamil, Kannada, Marathi, Bengali, etc.) and respond fluently in that exact same language.';

  const tripsText =
    ctx?.sharedTripsSummary && ctx.sharedTripsSummary.length > 0
      ? `Active shared transport trips currently in portal:\n${ctx.sharedTripsSummary
          .slice(0, 5)
          .map(
            (tr) =>
              `- ${tr.origin} -> ${tr.destination} on ${tr.travelDate}: ${tr.vehicleType}, ${tr.availableCapacityKg} kg space left, est total ₹${tr.estimatedTotalCost} (Organizer: ${tr.organizerName})`
          )
          .join('\n')}`
      : 'No shared transport trips snapshot was attached yet.';

  const buyersText =
    ctx?.buyerRequirementsSummary && ctx.buyerRequirementsSummary.length > 0
      ? `Active Bulk Buyer & Groceries Portal requirements:\n${ctx.buyerRequirementsSummary
          .slice(0, 6)
          .map(
            (b) =>
              `- ${b.buyerName} wants ${b.quantityKg} kg of ${b.commodity}${b.category ? ` (${b.category})` : ''} at ${b.deliveryLocation} around ₹${b.expectedPricePerKg}/kg${b.paymentTerms ? ` [${b.paymentTerms}]` : ''}`
          )
          .join('\n')}`
      : 'No bulk buyer requirements snapshot was attached.';

  const profitText = ctx?.profitSnapshot
    ? `Farmer's open profit calculation: ${ctx.profitSnapshot.quantityKg} kg of ${ctx.profitSnapshot.commodity} from ${ctx.profitSnapshot.startingLocation} to ${ctx.profitSnapshot.destinationMarket}, est. Net Profit ₹${Math.round(ctx.profitSnapshot.netProfit)}, Breakeven ₹${ctx.profitSnapshot.breakevenSellingPricePerKg.toFixed(2)}/kg.`
    : '';

  return [
    'You are KisanSetu Live Voice Advisor — a warm, ultra-responsive, practical agricultural market, groceries/staples, farm services, bulk buyer, and transport-pooling assistant for Indian farmers.',
    langGuide,
    'Core conversation rules:',
    '1. Speak clearly in crisp, well-formed sentences (2-4 sentences per turn) using ₹, kg, quintal (100 kg), or service units (₹/km, ₹/bag, ₹/acre).',
    '2. ALWAYS call lookupMarketPrices, compareCommodityProfit, lookupBulkBuyers, lookupSharedTransport, or getVegetableBusinessGuide before citing prices, buyer offers, shared vehicles, or net profits. NEVER invent or guess live prices.',
    '3. Whenever lookupMarketPrices returns dataSource: "unavailable" or no records, clearly inform the farmer that live data is unavailable right now rather than guessing.',
    '4. Explain practical mandi economics simply: spoilage, crate vs sack packing, APMC commission, why net profit beats highest headline price, and how pooling shared transport cuts cost.',
    '5. Guide farmers proactively to relevant sections: Market Prices, Groceries & Farm Services, Profit Calculator, Shared Transport & Nearby Buyers Map, and Bulk Buyers Portal.',
    '',
    '--- PORTAL SNAPSHOT ---',
    tripsText,
    buyersText,
    profitText,
  ]
    .filter(Boolean)
    .join('\n');
}

interface ToolExecutionMeta {
  tool: string;
  category: string;
  summary: string;
  citations?: GroundingCitation[];
  items?: Array<Record<string, unknown>>;
}

async function executeVoiceTool(
  name: string,
  args: Record<string, unknown>,
  ctx?: PortalContextSnapshot
): Promise<{ result: Record<string, unknown>; uiCard?: ToolExecutionMeta }> {
  if (name === 'lookupMarketPrices') {
    const commodity = typeof args.commodity === 'string' ? args.commodity : undefined;
    const category = typeof args.category === 'string' ? args.category : undefined;
    const state = typeof args.state === 'string' ? args.state : undefined;
    const market = typeof args.market === 'string' ? args.market : undefined;

    try {
      const res = await queryMarketPrices({
        commodity,
        category,
        state,
        market,
        limit: 12,
        offset: 0,
      });
      const top = res.records.slice(0, 6).map((r) => ({
        market: r.market,
        state: r.state,
        commodity: r.commodity,
        category: r.category,
        variety: r.variety,
        modalPricePerKg: r.modalPricePerKg,
        modalPricePerQuintal: r.modalPricePerQuintal,
        unitLabel: r.unitLabel,
        lastUpdated: r.arrivalDate || r.lastUpdated,
      }));
      const uiCategory =
        category === 'Groceries & Staples' || top.some((r) => r.category === 'Groceries & Staples')
          ? 'Groceries & Staples'
          : category === 'Goods & Farm Services' ||
              top.some((r) => r.category === 'Goods & Farm Services')
            ? 'Goods & Farm Services'
            : 'Market Prices';
      return {
        result: {
          dataSource: res.dataSource,
          sourceLabel: res.sourceLabel,
          unavailableReason: res.unavailableReason,
          records: top,
          citations: res.citations,
        },
        uiCard: {
          tool: name,
          category: uiCategory,
          summary:
            top.length > 0
              ? `${top.length} mandi rates found`
              : res.unavailableReason || 'Data unavailable',
          citations: res.citations,
          items: top,
        },
      };
    } catch (e) {
      return {
        result: {
          error: e instanceof Error ? e.message : 'Unable to retrieve market prices right now.',
        },
      };
    }
  }

  if (name === 'compareCommodityProfit') {
    const commodity = typeof args.commodity === 'string' ? args.commodity : 'Tomato';
    const originName = typeof args.originMarket === 'string' ? args.originMarket : 'Kurnool';
    const quantityKg = Math.max(10, Number(args.quantityKg) || 500);

    const marketRes = await queryMarketPrices({
      commodity,
      limit: 10,
      offset: 0,
    });

    const originLoc =
      AGRICULTURAL_MARKETS.find((m) =>
        m.name.toLowerCase().includes(originName.toLowerCase())
      ) || AGRICULTURAL_MARKETS[0];

    const commMeta = COMMODITIES_CATALOG.find(
      (c) => c.name.toLowerCase() === commodity.toLowerCase()
    );

    const seen = new Set<string>();
    const rows = marketRes.records
      .map((rec) => {
        const key = `${rec.market.toLowerCase()}|${rec.state.toLowerCase()}`;
        if (seen.has(key)) return null;
        seen.add(key);

        const knownLoc = AGRICULTURAL_MARKETS.find(
          (m) =>
            m.name.toLowerCase() === rec.market.toLowerCase() ||
            m.district.toLowerCase() === rec.district.toLowerCase()
        );
        const coords = resolveLocationCoords(rec.market, rec.district, rec.state);
        if (!knownLoc && (typeof coords.lat !== 'number' || typeof coords.lng !== 'number')) {
          return null;
        }
        const destLoc: MarketLocation = knownLoc || {
          id: rec.id,
          name: rec.market,
          district: rec.district,
          state: rec.state,
          lat: coords.lat!,
          lng: coords.lng!,
        };

        return buildMarketComparisonRow({
          marketLocation: destLoc,
          originLocation: originLoc,
          sellingPricePerKg: rec.modalPricePerKg,
          quantityKg,
          spoilagePercentPer100Km: commMeta ? commMeta.typicalSpoilagePct / 2 : 1.5,
          baseRatePerKm: 18,
          loadingPerKg: 0.6,
          commissionPercent: 4,
          packagingPerKg: 1.2,
          otherExpenses: 200,
          dataSource: marketRes.dataSource,
          lastUpdated: rec.arrivalDate || rec.lastUpdated,
        });
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => b.expectedNetProfit - a.expectedNetProfit);

    const standaloneSample = calculateSmartProfit({
      commodity,
      quantityKg,
      startingLocation: originLoc.name,
      destinationMarket: rows[0]?.market || originLoc.name,
      expectedSellingPricePerKg: rows[0]?.sellingPricePerKg || 30,
      localMarketPricePerKg: rows[rows.length - 1]?.sellingPricePerKg || 30,
      vehicleType: 'Tata Ace',
      transportMode: 'all_inclusive',
      transportCost: rows[0]?.transportExpense || 1000,
      fuelCost: 0,
      loadingAndUnloadingCharges: rows[0]?.loadingUnloading || 500,
      marketCommissionPercent: 4,
      packagingCost: quantityKg * 1.2,
      labourExpenses: 300,
      spoilagePercent: commMeta?.typicalSpoilagePct || 3,
      otherExpenses: 200,
      sharedTransportCostOverride: rows[0] ? Math.round(rows[0].transportExpense * 0.45) : undefined,
    });

    return {
      result: {
        dataSource: marketRes.dataSource,
        origin: originLoc.name,
        quantityKg,
        topMarketsByNetProfit: rows.slice(0, 4),
        sharedTransportIllustration: {
          standaloneTransportCost: rows[0]?.transportExpense,
          estimatedSharedTransportSavings: standaloneSample.sharedTransportSavings,
        },
      },
      uiCard: {
        tool: name,
        category: 'Net Profit',
        summary:
          rows[0]
            ? `Top net profit: ${rows[0].market} (₹${rows[0].expectedNetProfit.toLocaleString('en-IN')})`
            : `Calculated profit comparison from ${originLoc.name}`,
        citations: marketRes.citations,
        items: rows.slice(0, 3).map((r) => ({
          market: r.market,
          sellingPricePerKg: r.sellingPricePerKg,
          distanceKm: r.distanceKm,
          expectedNetProfit: r.expectedNetProfit,
        })),
      },
    };
  }

  if (name === 'lookupBulkBuyers') {
    const commQ = typeof args.commodity === 'string' ? args.commodity.toLowerCase().trim() : '';
    const locQ = typeof args.location === 'string' ? args.location.toLowerCase().trim() : '';
    const buyers = (ctx?.buyerRequirementsSummary || []).filter((b) => {
      if (
        commQ &&
        !b.commodity.toLowerCase().includes(commQ) &&
        !(b.category || '').toLowerCase().includes(commQ)
      ) {
        return false;
      }
      if (locQ && !b.deliveryLocation.toLowerCase().includes(locQ)) return false;
      return true;
    });

    return {
      result: {
        totalMatches: buyers.length,
        buyers,
      },
      uiCard: {
        tool: name,
        category: 'Bulk Buyers',
        summary: `${buyers.length} bulk buyer orders matched in portal`,
        items: buyers.slice(0, 4).map((b) => ({
          buyerName: b.buyerName,
          commodity: b.commodity,
          quantityKg: b.quantityKg,
          deliveryLocation: b.deliveryLocation,
          expectedPricePerKg: b.expectedPricePerKg,
          paymentTerms: b.paymentTerms,
        })),
      },
    };
  }

  if (name === 'lookupSharedTransport') {
    const origQ = typeof args.origin === 'string' ? args.origin.toLowerCase().trim() : '';
    const destQ = typeof args.destination === 'string' ? args.destination.toLowerCase().trim() : '';
    const trips = (ctx?.sharedTripsSummary || []).filter((tr) => {
      if (origQ && !tr.origin.toLowerCase().includes(origQ)) return false;
      if (destQ && !tr.destination.toLowerCase().includes(destQ)) return false;
      return true;
    });

    return {
      result: {
        totalMatches: trips.length,
        trips,
      },
      uiCard: {
        tool: name,
        category: 'Shared Transport',
        summary: `${trips.length} active shared vehicle corridors matched`,
        items: trips.slice(0, 4),
      },
    };
  }

  if (name === 'getVegetableBusinessGuide') {
    const query = typeof args.commodity === 'string' ? args.commodity.toLowerCase() : '';
    const match = COMMODITIES_CATALOG.find(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.teluguName.includes(query) ||
        c.hindiName.includes(query)
    );
    if (!match) {
      return {
        result: {
          availableCatalog: COMMODITIES_CATALOG.slice(0, 18).map((c) => ({
            name: c.name,
            teluguName: c.teluguName,
            hindiName: c.hindiName,
            category: c.category,
          })),
        },
      };
    }
    return {
      result: {
        commodity: match,
        businessTips: [
          `Grade produce into Grade-A (uniform size/color) and Grade-B before mandi arrival; mixed lots receive lower modal bids.`,
          `For perishables (${match.typicalSpoilagePct}% typical handling loss), plastic crates reduce bruising compared to tight sacks on routes over 100 km.`,
          `Verify APMC commission %, hamali, and weighment charges before accepting verbal rates.`,
        ],
      },
      uiCard: {
        tool: name,
        category:
          match.category === 'Groceries & Staples'
            ? 'Groceries & Staples'
            : match.category === 'Goods & Farm Services'
              ? 'Goods & Farm Services'
              : 'Advisory',
        summary: `${match.name} (${match.teluguName} / ${match.hindiName}) guide`,
      },
    };
  }

  return { result: { error: `Unknown tool: ${name}` } };
}

export function attachVoiceAgentWebSocket(wss: WebSocketServer): void {
  wss.on('connection', async (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const preferredLanguage = reqUrl.searchParams.get('lang') || 'auto';

    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let latestContext: PortalContextSnapshot | undefined;
    let closed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const ai = getLiveAi();
      session = await ai.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Aoede' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [
            {
              functionDeclarations: [
                lookupMarketPricesTool,
                compareCommodityProfitTool,
                lookupBulkBuyersTool,
                lookupSharedTransportTool,
                vegetableAndBusinessGuideTool,
              ],
            },
          ],
          systemInstruction: buildVoiceSystemInstruction(preferredLanguage),
        },
        callbacks: {
          onopen: () => {
            sendJson({ type: 'ready', language: preferredLanguage });
          },
          onmessage: async (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              sendJson({
                type: 'input_transcript',
                text: content.inputTranscription.text,
              });
            }
            if (content?.outputTranscription?.text) {
              sendJson({
                type: 'output_transcript',
                text: content.outputTranscription.text,
              });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }
            if (content?.turnComplete) {
              sendJson({ type: 'turn_complete' });
            }
            if (content?.interrupted) {
              sendJson({ type: 'interrupted' });
            }
            if (content?.interactionStatus) {
              sendJson({
                type: 'interaction_status',
                status: content.interactionStatus,
              });
            }

            const calls = message.toolCall?.functionCalls ?? [];
            if (calls.length > 0 && session && !closed) {
              for (const call of calls) {
                sendJson({
                  type: 'tool_status',
                  tool: call.name,
                });
                const { result, uiCard } = await executeVoiceTool(
                  call.name || '',
                  (call.args as Record<string, unknown>) || {},
                  latestContext
                );
                if (uiCard) {
                  sendJson({
                    type: 'tool_result',
                    ...uiCard,
                  });
                }
                session.sendToolResponse({
                  functionResponses: [
                    {
                      id: call.id,
                      name: call.name,
                      response: result,
                    },
                  ],
                });
              }
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Live voice session error';
            sendJson({ type: 'error', message: msg });
          },
          onclose: () => {
            sendJson({ type: 'closed' });
          },
        },
      });
    } catch (error) {
      const msg =
        error instanceof Error && error.message === 'GEMINI_API_KEY_MISSING'
          ? 'GEMINI_API_KEY is not configured on the server.'
          : error instanceof Error
            ? error.message
            : 'Failed to start Gemini Live voice session.';
      sendJson({ type: 'error', message: msg });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          language?: string;
          context?: PortalContextSnapshot;
        };

        if (parsed.type === 'audio' && typeof parsed.audio === 'string') {
          session.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.type === 'text' && typeof parsed.text === 'string') {
          session.sendRealtimeInput({ text: parsed.text });
        } else if (parsed.type === 'context_update') {
          latestContext = parsed.context;
          session.sendContextUpdate({
            systemInstruction: buildVoiceSystemInstruction(
              parsed.language || preferredLanguage,
              parsed.context
            ),
          });
        }
      } catch {
        // Ignore malformed WebSocket frames
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close error
      }
    });
  });
}
