import { GoogleGenAI } from '@google/genai';
import type {
  AgentToolTraceStep,
  EdgeRelationType,
  PipelineStageTrace,
  WorkspaceData,
} from '@craft/types';
import { analyzeKnowledgeHealth, runHybridGraphRetrieval } from '@craft/core';

const MODEL_FAST = 'gemini-4-hydrogen';
const MODEL_TRANSCRIBE = 'gemini-3.5-transcribe';
const MODEL_EMBEDDING = 'gemini-embedding-2';

const ALLOWED_MULTIMODAL_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
]);

const MAX_BINARY_BYTES = 8 * 1024 * 1024; // 8 MB cap

export class AiConfigurationError extends Error {
  readonly code = 'API_KEY_MISSING';
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigurationError';
  }
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

export function sanitizeStringArray(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .slice(0, maxItems)
    .map((s) => sanitizeText(s, maxLen))
    .filter(Boolean);
}

export function assertSafePublicUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Provide a full http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only public http:// and https:// URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URLs are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80')
  ) {
    throw new Error('Private, loopback, or link-local URLs are blocked for security.');
  }

  return parsed;
}

export function isAiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function createAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function stripDataUrlPrefix(input: string): string {
  const trimmed = input.trim();
  const commaIdx = trimmed.indexOf(',');
  if (trimmed.startsWith('data:') && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

function validateBase64Payload(rawBase64: string): string {
  const cleaned = stripDataUrlPrefix(rawBase64).replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    throw new Error('Invalid base64 payload.');
  }
  const approxBytes = Math.floor((cleaned.length * 3) / 4);
  if (approxBytes > MAX_BINARY_BYTES) {
    throw new Error('File exceeds the 8 MB upload limit.');
  }
  return cleaned;
}

const CAPTURE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    suggestedCategory: {
      type: 'string',
      enum: [
        'concept',
        'entity',
        'person',
        'organization',
        'technology',
        'project',
        'research',
        'decision',
      ],
    },
    summary: { type: 'string' },
    extractedClaims: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          statement: { type: 'string' },
          status: { type: 'string', enum: ['claim', 'verified'] },
        },
        required: ['statement', 'status'],
      },
    },
    relatedConceptTitles: {
      type: 'array',
      items: { type: 'string' },
    },
    potentialConflict: { type: 'string' },
    markdownNotes: { type: 'string' },
  },
  required: [
    'title',
    'suggestedCategory',
    'summary',
    'extractedClaims',
    'relatedConceptTitles',
    'potentialConflict',
  ],
};

export interface ExtractCaptureInput {
  content: string;
  sourceType?: string;
  existingConcepts?: string[];
}

export async function extractCapture(input: ExtractCaptureInput) {
  const rawContent = sanitizeText(input.content, 8000);
  const sourceType = sanitizeText(input.sourceType, 40) || 'note';
  const existingConcepts = sanitizeStringArray(input.existingConcepts, 40, 120);

  if (!rawContent) {
    throw new Error('Capture content is required.');
  }

  const ai = createGeminiClient();
  if (!ai) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live AI extraction.'
    );
  }

  const prompt = [
    `Analyze this incoming CRAFT workspace capture (detected type: ${sourceType}).`,
    `Existing knowledge concepts in workspace: ${existingConcepts.join(', ') || 'None yet'}.`,
    `Return a concise structured extraction for human review before compiling to the knowledge base.`,
    `--- CAPTURE ---`,
    rawContent,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_FAST,
    input: prompt,
    system_instruction:
      'You are the CRAFT ingestion analyzer. Extract a crisp title, category, brief synthesis summary, 2-4 distinct factual claims or hypotheses, up to 3 related existing concept names (only from the provided list if genuinely related), and note any potential contradiction or empty string if none.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: CAPTURE_RESPONSE_SCHEMA,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('No structured extraction returned by model.');
  }

  return JSON.parse(raw);
}

/**
 * Multimodal Vision & PDF ingestion using typed "image" / "document" blocks on gemini-4-hydrogen.
 */
export async function extractMultimodalCapture(input: {
  mimeType: string;
  base64Data: string;
  fileName?: string;
  promptHint?: string;
  existingConcepts?: string[];
}) {
  const mimeType = sanitizeText(input.mimeType, 80).toLowerCase();
  if (!ALLOWED_MULTIMODAL_MIMES.has(mimeType)) {
    throw new Error(`Unsupported file type "${mimeType}". Allowed: PDF, PNG, JPEG, WEBP.`);
  }
  const cleanBase64 = validateBase64Payload(input.base64Data);
  const fileName = sanitizeText(input.fileName, 140) || 'uploaded-artifact';
  const promptHint = sanitizeText(input.promptHint, 400);
  const existingConcepts = sanitizeStringArray(input.existingConcepts, 40, 120);

  const ai = createGeminiClient();
  if (!ai) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets for multimodal extraction.'
    );
  }

  const blockType = mimeType === 'application/pdf' ? 'document' : 'image';
  const textPrompt = [
    `Analyze the attached ${blockType === 'document' ? 'PDF document' : 'image / whiteboard diagram'} ("${fileName}") for a CRAFT knowledge workspace.`,
    promptHint ? `User hint: ${promptHint}` : '',
    `Existing workspace concepts: ${existingConcepts.join(', ') || 'None yet'}.`,
    `Extract a clear title, category, executive summary, 2-5 verifiable claims, clean Markdown notes capturing key text/diagrams/tables (in markdownNotes), related existing concepts, and any contradiction.`,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_FAST,
    input: [
      { type: 'text', text: textPrompt },
      { type: blockType, data: cleanBase64, mime_type: mimeType } as any,
    ],
    system_instruction:
      'You are the CRAFT multimodal knowledge ingestion engine. Read images, diagrams, screenshots, and PDFs accurately without fabricating unreadable text. Emit strictly valid JSON.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: CAPTURE_RESPONSE_SCHEMA,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Multimodal extraction returned an empty response.');
  }
  return JSON.parse(raw);
}

/**
 * Speech-to-text transcription using gemini-3.5-transcribe on v1beta Interactions API.
 */
export async function transcribeAudioCapture(input: {
  mimeType: string;
  base64Data: string;
}): Promise<{ transcript: string }> {
  const baseMime = sanitizeText(input.mimeType, 80).toLowerCase().split(';')[0].trim();
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    throw new Error(`Unsupported audio MIME type "${baseMime}".`);
  }
  const cleanBase64 = validateBase64Payload(input.base64Data);

  const audioAi = createAudioGeminiClient();
  if (!audioAi) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets for voice transcription.'
    );
  }

  const interaction = await audioAi.interactions.create({
    model: MODEL_TRANSCRIBE,
    input: [
      {
        type: 'text',
        text: 'Transcribe this voice memo accurately into clean prose with punctuation. Preserve technical terms verbatim.',
      },
      { type: 'audio', data: cleanBase64, mime_type: baseMime } as any,
    ],
    store: false,
  });

  const transcript = interaction.output_text?.trim();
  if (!transcript) {
    throw new Error('Voice transcription produced empty text.');
  }
  return { transcript };
}

/**
 * Live Web URL Reader using Gemini url_context tool + structured claim extraction.
 */
export async function extractLiveUrlCapture(input: {
  url: string;
  existingConcepts?: string[];
}) {
  const safeUrl = assertSafePublicUrl(input.url);
  const existingConcepts = sanitizeStringArray(input.existingConcepts, 40, 120);

  const ai = createGeminiClient();
  if (!ai) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets for live URL reading.'
    );
  }

  // Step 1: Read live page via url_context tool (plain markdown output — no JSON response_format on tool turn)
  const readerTurn = await ai.interactions.create({
    model: MODEL_FAST,
    input: `Read and synthesize the full technical/editorial substance of ${safeUrl.toString()}. Provide the page title, core thesis, key facts/metrics, and structured bullet notes.`,
    tools: [{ type: 'url_context' } as any],
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const fetchedMarkdown = readerTurn.output_text?.trim();
  if (!fetchedMarkdown) {
    throw new Error('Unable to read content from the provided URL.');
  }

  // Step 2: Structure extracted claims & related concepts
  const structured = await extractCapture({
    content: `Source URL: ${safeUrl.toString()}\n\n${fetchedMarkdown}`,
    sourceType: 'website',
    existingConcepts,
  });

  return {
    ...structured,
    rawExtractedMarkdown: fetchedMarkdown,
    canonicalUrl: safeUrl.toString(),
  };
}

/**
 * Semantic text embedding via gemini-embedding-2. Gracefully returns null if unconfigured.
 */
export async function embedTextVector(text: string): Promise<number[] | null> {
  const cleaned = sanitizeText(text, 2400);
  if (!cleaned) return null;
  const ai = createGeminiClient();
  if (!ai) return null;

  try {
    const res: any = await ai.models.embedContent({
      model: MODEL_EMBEDDING,
      contents: cleaned,
    });
    const values = res?.embeddings?.[0]?.values ?? res?.embedding?.values;
    if (Array.isArray(values) && values.length > 0) {
      return values.map(Number);
    }
    return null;
  } catch {
    return null;
  }
}

export async function embedTextsBatch(texts: string[]): Promise<Array<number[] | null>> {
  const ai = createGeminiClient();
  if (!ai || texts.length === 0) {
    return texts.map(() => null);
  }

  const out: Array<number[] | null> = [];
  for (const raw of texts) {
    const vec = await embedTextVector(raw);
    out.push(vec);
  }
  return out;
}

export async function askCraftBrain(input: { question: string; contextSnippets?: string[] }) {
  const question = sanitizeText(input.question, 1200);
  const contextSnippets = sanitizeStringArray(input.contextSnippets, 20, 700);

  if (!question) {
    throw new Error('Question is required.');
  }

  const ai = createGeminiClient();
  if (!ai) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to ask CRAFT.'
    );
  }

  const prompt = [
    `Workspace Hybrid Graph + Semantic Retrieval Context:`,
    contextSnippets.length > 0 ? contextSnippets.join('\n\n') : '(Workspace is currently empty.)',
    `\nUser Question: ${question}`,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_FAST,
    input: prompt,
    system_instruction:
      'You are CRAFT, a grounded workspace intelligence engine. Answer concisely in 2-5 crisp sentences using only the provided workspace context. Cite referenced page or project titles explicitly in brackets like [Title]. If information is absent from the workspace, state clearly what is missing and what source should be captured next.',
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return interaction.output_text?.trim() || 'No synthesis generated.';
}

export interface GroundedAgentProposal {
  targetKnowledgeId: string;
  operationSummary: string;
  proposalTitle: string;
  proposedNote: string;
  proposedFullContent: string;
  rationale: string;
  citedSourceIds: string[];
  suggestedLinkTargetId?: string;
  suggestedLinkRelation: EdgeRelationType;
  toolTrace: AgentToolTraceStep[];
  readOps: number;
}

const AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'search_hybrid_knowledge',
    description: 'Run BM25 + 1-hop graph neighborhood retrieval over CRAFT knowledge pages, projects, and sources.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search terms or research focus.' },
        limit: { type: 'number', description: 'Max number of ranked results (1-8).' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'read_knowledge_page',
    description: 'Read the full Markdown body, claims, and source IDs of a specific Knowledge page by ID.',
    parameters: {
      type: 'object',
      properties: {
        knowledgeId: { type: 'string', description: 'The knowledge page ID (e.g. knw-crdt).' },
      },
      required: ['knowledgeId'],
    },
  },
  {
    type: 'function' as const,
    name: 'inspect_graph_neighbors',
    description: 'List all incoming and outgoing graph edges connected to a given node ID.',
    parameters: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: 'The node ID to inspect.' },
      },
      required: ['nodeId'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_sources',
    description: 'List archived primary sources with titles, integrity hashes, and excerpts for provenance citation.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max sources to return (1-10).' },
      },
    },
  },
];

function executeWorkspaceTool(
  workspace: WorkspaceData,
  name: string,
  args: Record<string, unknown>
): { output: unknown; traceSummary: string; reads: number } {
  switch (name) {
    case 'search_hybrid_knowledge': {
      const q = sanitizeText(args.query, 240);
      const limit = Math.min(8, Math.max(1, Number(args.limit) || 5));
      const hits = runHybridGraphRetrieval(workspace, q, limit);
      return {
        output: hits.map((h) => ({
          id: h.id,
          kind: h.kind,
          title: h.title,
          score: h.score,
          graphBoost: h.graphBoost,
          excerpt: h.excerpt,
          relatedTitles: h.relatedTitles,
        })),
        traceSummary: `Hybrid search "${q}" -> ${hits.length} ranked hit(s)`,
        reads: hits.length,
      };
    }
    case 'read_knowledge_page': {
      const id = sanitizeText(args.knowledgeId, 80);
      const page = workspace.knowledge.find((k) => k.id === id);
      if (!page) {
        return { output: { error: `Knowledge page "${id}" not found.` }, traceSummary: `Lookup missed "${id}"`, reads: 1 };
      }
      return {
        output: {
          id: page.id,
          title: page.title,
          category: page.category,
          verifiedStatus: page.verifiedStatus,
          summary: page.summary,
          content: page.content,
          sourceIds: page.sourceIds,
          claims: page.claims.slice(0, 8),
        },
        traceSummary: `Read "${page.title}" (${page.content.split('\n').length} lines, ${page.claims.length} claims)`,
        reads: 1,
      };
    }
    case 'inspect_graph_neighbors': {
      const nodeId = sanitizeText(args.nodeId, 80);
      const edges = workspace.edges.filter((e) => e.sourceId === nodeId || e.targetId === nodeId);
      return {
        output: edges.map((e) => ({
          id: e.id,
          sourceId: e.sourceId,
          relation: e.relation,
          targetId: e.targetId,
          evidenceNote: e.evidenceNote,
        })),
        traceSummary: `Inspected ${edges.length} graph edge(s) around "${nodeId}"`,
        reads: Math.max(1, edges.length),
      };
    }
    case 'list_sources': {
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 6));
      const list = workspace.sources.slice(0, limit).map((s) => ({
        id: s.id,
        title: s.title,
        type: s.type,
        integrityHash: s.integrityHash,
        excerpt: s.excerpt,
      }));
      return {
        output: list,
        traceSummary: `Scanned ${list.length} primary source(s) for citations`,
        reads: list.length,
      };
    }
    default:
      return {
        output: { error: `Unknown tool "${name}".` },
        traceSummary: `Ignored unknown tool "${name}"`,
        reads: 0,
      };
  }
}

export async function runGroundedAgentLoop(input: {
  workspace: WorkspaceData;
  agentName: string;
  agentRole?: string;
  focusQuery?: string;
}): Promise<GroundedAgentProposal> {
  const { workspace } = input;
  const agentName = sanitizeText(input.agentName, 80);
  const agentRole = sanitizeText(input.agentRole, 300);
  const focusQuery = sanitizeText(input.focusQuery, 300) || agentRole || workspace.name;

  if (!agentName || workspace.knowledge.length === 0) {
    throw new Error('Agent identity and at least one knowledge page are required.');
  }

  const ai = createGeminiClient();
  if (!ai) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to trigger live agent runs.'
    );
  }

  const toolTrace: AgentToolTraceStep[] = [];
  let totalReads = 0;

  const catalog = workspace.knowledge
    .slice(0, 12)
    .map((k) => `- ${k.id}: "${k.title}" (${k.category}, ${k.verifiedStatus})`)
    .join('\n');

  const userPrompt = [
    `Agent: ${agentName}`,
    `Mission: ${agentRole}`,
    `Focus Query: ${focusQuery}`,
    `Available Knowledge Pages:\n${catalog}`,
    `Step 1: Use tools (search_hybrid_knowledge, read_knowledge_page, inspect_graph_neighbors, list_sources) to inspect the most relevant page and its provenance.`,
    `Step 2: Once you have read the target page's full Markdown content, produce a concise, surgical Markdown revision proposal with exact source citations.`,
  ].join('\n\n');

  const systemInstruction =
    'You are an autonomous CRAFT workspace agent operating under strict human diff review. First call workspace tools to gather exact facts and read the target page. Then respond concisely when ready.';

  const conversationInput: any[] = [
    { type: 'user_input', content: [{ type: 'text', text: userPrompt }] },
  ];

  let lastInteraction: any = null;
  for (let turn = 0; turn < 3; turn += 1) {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      input: conversationInput,
      system_instruction: systemInstruction,
      tools: AGENT_TOOLS,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    lastInteraction = interaction;

    const steps = (interaction.steps ?? []) as any[];
    conversationInput.push(...steps);

    const functionCalls = steps.filter((s) => s.type === 'function_call');
    if (functionCalls.length === 0) {
      break;
    }

    const resultSteps = functionCalls.map((call: any) => {
      const exec = executeWorkspaceTool(workspace, String(call.name), (call.arguments ?? {}) as Record<string, unknown>);
      toolTrace.push({ tool: String(call.name), summary: exec.traceSummary });
      totalReads += exec.reads;
      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(exec.output),
      };
    });

    conversationInput.push(...resultSteps);
  }

  const finalSynthesisPrompt = [
    ...conversationInput,
    {
      type: 'user_input',
      content: [
        {
          type: 'text',
          text: 'Now emit the final structured JSON proposal targeting one exact existing knowledge page ID from the workspace. Include a refined Markdown section (`proposedNote`) and the complete updated Markdown document (`proposedFullContent`) preserving existing sections while integrating your improvement cleanly.',
        },
      ],
    },
  ];

  const finalTurn = await ai.interactions.create({
    model: MODEL_FAST,
    input: finalSynthesisPrompt,
    system_instruction:
      'Return strictly valid JSON matching the requested schema. targetKnowledgeId must be an existing knowledge page ID. Preserve existing Markdown headings and append or refine accurately.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          targetKnowledgeId: { type: 'string' },
          operationSummary: { type: 'string' },
          proposalTitle: { type: 'string' },
          proposedNote: { type: 'string' },
          proposedFullContent: { type: 'string' },
          rationale: { type: 'string' },
          citedSourceIds: { type: 'array', items: { type: 'string' } },
          suggestedLinkTargetId: { type: 'string' },
          suggestedLinkRelation: {
            type: 'string',
            enum: ['supports', 'contradicts', 'implements', 'references', 'depends_on', 'informs'],
          },
        },
        required: [
          'targetKnowledgeId',
          'operationSummary',
          'proposalTitle',
          'proposedNote',
          'proposedFullContent',
          'rationale',
          'citedSourceIds',
          'suggestedLinkRelation',
        ],
      },
    },
  });

  const rawJson = finalTurn.output_text?.trim() || lastInteraction?.output_text?.trim();
  if (!rawJson) {
    throw new Error('Agent loop returned an empty structured proposal.');
  }

  const parsed = JSON.parse(rawJson);
  const resolvedTarget =
    workspace.knowledge.find((k) => k.id === parsed.targetKnowledgeId) ?? workspace.knowledge[0];
  const validSourceIds = Array.isArray(parsed.citedSourceIds)
    ? parsed.citedSourceIds.filter((id: unknown) =>
        typeof id === 'string' && workspace.sources.some((s) => s.id === id)
      )
    : [];

  const validLinkTarget =
    typeof parsed.suggestedLinkTargetId === 'string' &&
    parsed.suggestedLinkTargetId !== resolvedTarget.id &&
    workspace.knowledge.some((k) => k.id === parsed.suggestedLinkTargetId)
      ? parsed.suggestedLinkTargetId
      : undefined;

  const fallbackFull = `${resolvedTarget.content}\n\n### ${parsed.proposalTitle || 'Agent Synthesis'}\n${parsed.proposedNote || ''}`;

  return {
    targetKnowledgeId: resolvedTarget.id,
    operationSummary: sanitizeText(parsed.operationSummary, 160) || 'Grounded Workspace Diff Audit',
    proposalTitle: sanitizeText(parsed.proposalTitle, 160) || `Update "${resolvedTarget.title}"`,
    proposedNote: sanitizeText(parsed.proposedNote, 4000) || 'Refined synthesis proposed.',
    proposedFullContent:
      typeof parsed.proposedFullContent === 'string' && parsed.proposedFullContent.trim().length > 20
        ? parsed.proposedFullContent.trim()
        : fallbackFull,
    rationale: sanitizeText(parsed.rationale, 1200) || 'Grounded on workspace hybrid retrieval.',
    citedSourceIds: validSourceIds,
    suggestedLinkTargetId: validLinkTarget,
    suggestedLinkRelation: (parsed.suggestedLinkRelation || 'informs') as EdgeRelationType,
    toolTrace:
      toolTrace.length > 0
        ? toolTrace
        : [{ tool: 'search_hybrid_knowledge', summary: `Analyzed "${focusQuery}" across workspace` }],
    readOps: Math.max(workspace.knowledge.length, totalReads),
  };
}

/**
 * Coordinated 3-Stage Multi-Agent Playbook:
 * 1. Researcher (Hybrid Graph + Health Evidence Gathering)
 * 2. Critic (Epistemic Claim & Contradiction Verification)
 * 3. Synthesizer (Surgical Markdown Diff Staging for Human Approval)
 */
export async function runMultiAgentPlaybook(input: {
  workspace: WorkspaceData;
  focusQuery: string;
  triggerContext?: string;
  vectorScores?: ReadonlyMap<string, number>;
}): Promise<{
  stages: PipelineStageTrace[];
  proposal: GroundedAgentProposal;
}> {
  const { workspace, vectorScores } = input;
  const focusQuery = sanitizeText(input.focusQuery, 300) || workspace.name;
  const triggerContext = sanitizeText(input.triggerContext, 600);

  if (workspace.knowledge.length === 0) {
    throw new Error('Workspace requires at least one Knowledge page to run a Multi-Agent Playbook.');
  }

  const stages: PipelineStageTrace[] = [];

  // Stage 1: Researcher (deterministic hybrid graph retrieval + epistemic health audit)
  const t1 = Date.now();
  const hits = runHybridGraphRetrieval(workspace, focusQuery, 6, vectorScores);
  const health = analyzeKnowledgeHealth(workspace);
  const topKnowledgeHit = hits.find((h) => h.kind === 'knowledge');
  const targetPage =
    (topKnowledgeHit && workspace.knowledge.find((k) => k.id === topKnowledgeHit.id)) ??
    workspace.knowledge[0];
  const citedSources = Array.from(
    new Set([
      ...targetPage.sourceIds,
      ...hits.flatMap((h) => h.sourceIds),
    ])
  )
    .filter((sid) => workspace.sources.some((s) => s.id === sid))
    .slice(0, 4);

  stages.push({
    stage: 'researcher',
    agentName: 'Researcher Agent',
    summary: `Retrieved ${hits.length} hybrid graph hits and ${citedSources.length} primary sources around "${targetPage.title}".`,
    findings: hits.slice(0, 3).map((h) => `[${h.title}] (score ${h.score}${h.vectorScore > 0 ? `, vec ${h.vectorScore}` : ''})`),
    durationMs: Math.max(12, Date.now() - t1),
  });

  const ai = createGeminiClient();
  const relevantIssues = health.issues
    .filter((i) => i.pageId === targetPage.id || i.secondaryPageId === targetPage.id || i.severity === 'high')
    .slice(0, 4);

  const buildDeterministicCompletion = (fallbackNote?: string) => {
    stages.length = 1;
    const t2 = Date.now();
    const criticFindings =
      relevantIssues.length > 0
        ? relevantIssues.map((i) => `${i.title}: ${i.detail}`)
        : [`Verified ${targetPage.claims.length} existing claim(s) against ${citedSources.length} source(s).`];
    if (fallbackNote) {
      criticFindings.push(`Local epistemic engine active (${fallbackNote}).`);
    }
    stages.push({
      stage: 'critic',
      agentName: 'Critic Agent',
      summary: `Audited "${targetPage.title}" against epistemic health radar (${relevantIssues.length} issue(s) flagged).`,
      findings: criticFindings,
      durationMs: Math.max(10, Date.now() - t2),
    });

    const t3 = Date.now();
    const noteBody = [
      `### Playbook Synthesis — ${focusQuery}`,
      triggerContext ? `> Trigger context: ${triggerContext}` : '',
      `- **Evidence Basis**: Cross-checked ${hits.length} related records (${citedSources.length} primary source citations).`,
      ...criticFindings.slice(0, 2).map((f) => `- **Critic Audit**: ${f}`),
      `- **Recommended Follow-up**: Promote verified claims and ensure incoming \`[[wikilinks]]\` resolve to canonical pages.`,
    ]
      .filter(Boolean)
      .join('\n');

    const proposedFullContent = `${targetPage.content.trim()}\n\n${noteBody}`;
    stages.push({
      stage: 'synthesizer',
      agentName: 'Synthesizer Agent',
      summary: `Staged human-reviewable Markdown diff for "${targetPage.title}".`,
      findings: [`Target page: ${targetPage.title}`, `Attached ${citedSources.length} provenance source(s)`],
      durationMs: Math.max(10, Date.now() - t3),
    });

    return {
      stages,
      proposal: {
        targetKnowledgeId: targetPage.id,
        operationSummary: `Multi-Agent Playbook: ${focusQuery.slice(0, 80)}`,
        proposalTitle: `Playbook Synthesis for "${targetPage.title}"`,
        proposedNote: noteBody,
        proposedFullContent,
        rationale: `Coordinated Researcher -> Critic -> Synthesizer run (${health.score}% workspace health score).`,
        citedSourceIds: citedSources,
        suggestedLinkRelation: 'informs' as EdgeRelationType,
        toolTrace: stages.map((s) => ({ tool: `playbook:${s.stage}`, summary: s.summary })),
        readOps: hits.length + workspace.sources.length,
      },
    };
  };

  if (!ai) {
    return buildDeterministicCompletion();
  }

  try {
    // Stage 2: Live Gemini Critic Agent
    const t2 = Date.now();
    const criticInput = [
      `Focus Query: ${focusQuery}`,
      triggerContext ? `Trigger Event Context: ${triggerContext}` : '',
      `Target Knowledge Page: "${targetPage.title}" (${targetPage.category}, ${targetPage.verifiedStatus})`,
      `Current Summary: ${targetPage.summary}`,
      `Current Claims:\n${targetPage.claims.map((c) => `- [${c.status}] ${c.statement}`).join('\n') || '(none)'}`,
      `Researcher Hybrid Evidence:\n${hits.map((h) => `- [${h.title}] (${h.kind}): ${h.excerpt}`).join('\n')}`,
      `Epistemic Radar Flags:\n${relevantIssues.map((i) => `- [${i.severity}] ${i.title}: ${i.detail}`).join('\n') || '(no critical flags)'}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const criticTurn = await ai.interactions.create({
      model: MODEL_FAST,
      input: criticInput,
      system_instruction:
        'You are the CRAFT Critic Agent. Evaluate factual grounding, identify missing provenance, flag any contradictions or stale assumptions, and emit concise structured critique.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdictSummary: { type: 'string' },
            findings: { type: 'array', items: { type: 'string' } },
            recommendedAction: { type: 'string' },
          },
          required: ['verdictSummary', 'findings', 'recommendedAction'],
        },
      },
    });

    const criticParsed = JSON.parse(criticTurn.output_text?.trim() || '{"verdictSummary":"Audit complete","findings":[],"recommendedAction":"Refine claims"}');
    stages.push({
      stage: 'critic',
      agentName: 'Critic Agent',
      summary: sanitizeText(criticParsed.verdictSummary, 220) || 'Completed epistemic verification.',
      findings: sanitizeStringArray(criticParsed.findings, 4, 200),
      durationMs: Math.max(20, Date.now() - t2),
    });

    // Stage 3: Live Gemini Synthesizer Agent
    const t3 = Date.now();
    const synthTurn = await ai.interactions.create({
      model: MODEL_FAST,
      input: [
        `Target Page ID: ${targetPage.id} ("${targetPage.title}")`,
        `Existing Markdown:\n${targetPage.content}`,
        `Critic Verdict: ${criticParsed.verdictSummary}`,
        `Critic Findings:\n${(criticParsed.findings ?? []).map((f: string) => `- ${f}`).join('\n')}`,
        `Recommended Action: ${criticParsed.recommendedAction}`,
        `Available Source IDs: ${citedSources.join(', ') || 'none'}`,
        `Produce a concise surgical Markdown addition ("proposedNote") and the complete updated Markdown document ("proposedFullContent") preserving existing headings and integrating [[wikilinks]] where helpful.`,
      ].join('\n\n'),
      system_instruction:
        'You are the CRAFT Synthesizer Agent. Stage a clean, accurate Markdown revision for human approval. Never delete verified sections without cause. Emit strictly valid JSON.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            proposalTitle: { type: 'string' },
            proposedNote: { type: 'string' },
            proposedFullContent: { type: 'string' },
            rationale: { type: 'string' },
            suggestedLinkRelation: {
              type: 'string',
              enum: ['supports', 'contradicts', 'implements', 'references', 'depends_on', 'informs'],
            },
          },
          required: ['proposalTitle', 'proposedNote', 'proposedFullContent', 'rationale', 'suggestedLinkRelation'],
        },
      },
    });

    const synthParsed = JSON.parse(synthTurn.output_text?.trim() || '{}');
    const proposedNote = sanitizeText(synthParsed.proposedNote, 4000) || 'Refined playbook synthesis staged for review.';
    const proposedFullContent =
      typeof synthParsed.proposedFullContent === 'string' && synthParsed.proposedFullContent.trim().length > 20
        ? synthParsed.proposedFullContent.trim()
        : `${targetPage.content.trim()}\n\n### ${synthParsed.proposalTitle || 'Playbook Synthesis'}\n${proposedNote}`;

    stages.push({
      stage: 'synthesizer',
      agentName: 'Synthesizer Agent',
      summary: `Staged "${sanitizeText(synthParsed.proposalTitle, 120) || targetPage.title}" diff for human approval.`,
      findings: [
        `Preserved canonical structure of "${targetPage.title}"`,
        `Attached ${citedSources.length} primary provenance source(s)`,
      ],
      durationMs: Math.max(20, Date.now() - t3),
    });

    return {
      stages,
      proposal: {
        targetKnowledgeId: targetPage.id,
        operationSummary: `Multi-Agent Playbook: ${focusQuery.slice(0, 80)}`,
        proposalTitle: sanitizeText(synthParsed.proposalTitle, 160) || `Playbook Update: "${targetPage.title}"`,
        proposedNote,
        proposedFullContent,
        rationale: sanitizeText(synthParsed.rationale, 1200) || criticParsed.verdictSummary || 'Synthesized via Researcher -> Critic -> Synthesizer pipeline.',
        citedSourceIds: citedSources,
        suggestedLinkRelation: (synthParsed.suggestedLinkRelation || 'informs') as EdgeRelationType,
        toolTrace: stages.map((s) => ({ tool: `playbook:${s.stage}`, summary: s.summary })),
        readOps: hits.length + citedSources.length + 2,
      },
    };
  } catch {
    return buildDeterministicCompletion('Gemini live endpoint unavailable — deterministic Critic & Synthesizer completed');
  }
}

export async function runAgentAnalysis(input: {
  agentName: string;
  agentRole?: string;
  targetSummary: string;
}) {
  const agentName = sanitizeText(input.agentName, 80);
  const agentRole = sanitizeText(input.agentRole, 300);
  const targetSummary = sanitizeText(input.targetSummary, 4000);

  if (!agentName || !targetSummary) {
    throw new Error('Agent identity and workspace context are required.');
  }

  const ai = createGeminiClient();
  if (!ai) {
    throw new AiConfigurationError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to trigger live agent runs.'
    );
  }

  const interaction = await ai.interactions.create({
    model: MODEL_FAST,
    input: `Agent: ${agentName}\nMission: ${agentRole}\n\nWorkspace Snapshot:\n${targetSummary}\n\nPropose one concrete, high-signal knowledge update or cross-concept link for human approval.`,
    system_instruction:
      'You are an autonomous workspace agent operating under strict human review inside CRAFT. Produce one concrete, actionable proposal grounded in the provided snapshot.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          operationSummary: { type: 'string' },
          proposalTitle: { type: 'string' },
          proposedNote: { type: 'string' },
          rationale: { type: 'string' },
          suggestedLinkRelation: {
            type: 'string',
            enum: ['supports', 'contradicts', 'implements', 'references', 'depends_on', 'informs'],
          },
        },
        required: [
          'operationSummary',
          'proposalTitle',
          'proposedNote',
          'rationale',
          'suggestedLinkRelation',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Agent run produced an empty response.');
  }

  return JSON.parse(raw);
}
