import type { McpToolDefinition } from '@craft/types';
import type { CollectionManifest, FieldSpec } from './schema';

function fieldToJsonSchema(field: FieldSpec): Record<string, unknown> {
  switch (field.type) {
    case 'number':
      return { type: field.nullable ? ['number', 'null'] : 'number', description: field.ui.label };
    case 'boolean':
      return { type: field.nullable ? ['boolean', 'null'] : 'boolean', description: field.ui.label };
    case 'string_array':
      return {
        type: 'array',
        items: { type: 'string' },
        description: field.ui.label,
      };
    case 'json':
      return {
        type: field.nullable ? ['object', 'array', 'null'] : ['object', 'array'],
        description: field.ui.label,
      };
    case 'enum':
      return {
        type: field.nullable ? ['string', 'null'] : 'string',
        enum: field.options ? [...field.options] : undefined,
        description: field.ui.label,
      };
    case 'date':
      return {
        type: field.nullable ? ['string', 'null'] : 'string',
        format: 'date-time',
        description: field.ui.label,
      };
    default:
      return {
        type: field.nullable ? ['string', 'null'] : 'string',
        maxLength: field.maxLength,
        description: field.ui.label,
      };
  }
}

export function generateOpenApiSpec(
  manifests: readonly CollectionManifest[],
  serverUrl = '/api'
): Record<string, unknown> {
  const schemas: Record<string, unknown> = {};
  const paths: Record<string, unknown> = {
    '/openapi.json': {
      get: {
        summary: 'Download compiled CRAFT OpenAPI 3.1 contract',
        tags: ['Bridge'],
        responses: { '200': { description: 'OpenAPI 3.1 JSON document' } },
      },
    },
    '/mcp/tools': {
      get: {
        summary: 'List MCP-compatible external agent tools',
        tags: ['MCP'],
        responses: { '200': { description: 'Array of tool schemas' } },
      },
    },
    '/mcp/call': {
      post: {
        summary: 'Invoke a policy-enforced MCP tool via Bearer API Key or Session',
        tags: ['MCP'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['tool', 'arguments'],
                properties: {
                  tool: { type: 'string' },
                  workspaceId: { type: 'string' },
                  arguments: { type: 'object' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Tool execution result' } },
      },
    },
  };

  for (const manifest of manifests) {
    const properties: Record<string, unknown> = {
      id: { type: 'string', description: 'Unique record identifier' },
    };
    const required: string[] = ['id'];

    for (const field of manifest.fields) {
      if (field.name === 'keyHash' || field.name === 'passwordHash') continue;
      properties[field.name] = fieldToJsonSchema(field);
      if (field.required) required.push(field.name);
    }

    schemas[manifest.entityName] = {
      type: 'object',
      description: manifest.description,
      properties,
      required,
    };

    const collectionPath = `/collections/${manifest.name}/records`;
    const recordPath = `/collections/${manifest.name}/records/{id}`;
    const tag = manifest.kind === 'system' ? 'System Collections' : manifest.kind === 'custom' ? 'Custom Collections' : 'Domain Collections';

    const pathOps: Record<string, unknown> = {
      get: {
        summary: `List ${manifest.label}`,
        description: `${manifest.description} (Policy: ${manifest.rules.list})`,
        tags: [tag],
        parameters: [
          ...(manifest.workspaceScoped
            ? [{ name: 'workspaceId', in: 'query', schema: { type: 'string' } }]
            : []),
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Full-text search query' },
          { name: 'expand', in: 'query', schema: { type: 'string' }, description: 'Comma-separated relation fields to expand' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 100 } },
        ],
        responses: {
          '200': {
            description: `Paginated list of ${manifest.label}`,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total: { type: 'integer' },
                    records: { type: 'array', items: { $ref: `#/components/schemas/${manifest.entityName}` } },
                  },
                },
              },
            },
          },
        },
      },
    };

    if (manifest.rules.create !== 'system_only') {
      pathOps.post = {
        summary: `Create ${manifest.singularLabel}`,
        description: `Validated against ${manifest.name} manifest contract (Policy: ${manifest.rules.create})`,
        tags: [tag],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: `#/components/schemas/${manifest.entityName}` },
            },
          },
        },
        responses: { '201': { description: 'Created record' } },
      };
    }

    paths[collectionPath] = pathOps;

    const itemOps: Record<string, unknown> = {
      get: {
        summary: `Get ${manifest.singularLabel} by ID`,
        tags: [tag],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Record detail' } },
      },
    };
    if (manifest.rules.update !== 'system_only') {
      itemOps.patch = {
        summary: `Update ${manifest.singularLabel}`,
        tags: [tag],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated record' } },
      };
    }
    if (manifest.rules.delete !== 'system_only') {
      itemOps.delete = {
        summary: `Delete ${manifest.singularLabel}`,
        tags: [tag],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted record ID' } },
      };
    }
    paths[recordPath] = itemOps;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'CRAFT Universal Workspace Brain API',
      version: '3.0.0',
      description:
        'Dynamically compiled OpenAPI 3.1 contract generated from CRAFT Native Manifest Registry (System, Domain & Custom Collections).',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Scoped Agent API Key (craft_live_...) or Authenticated User Session Token (craft_sess_...)',
        },
      },
      schemas,
    },
    security: [{ BearerAuth: [] }],
    paths,
  };
}

export function getMcpToolDefinitions(manifests: readonly CollectionManifest[]): McpToolDefinition[] {
  const queryableCollections = manifests
    .filter((m) => m.name !== '_api_keys' && m.name !== '_users')
    .map((m) => m.name);

  return [
    {
      name: 'search_brain',
      description:
        'Run Hybrid RRF retrieval (BM25 + Semantic Vector + 1-hop Knowledge Graph) across canonical knowledge pages, projects, and sources.',
      requiredScope: 'knowledge:read',
      inputSchema: {
        type: 'object',
        required: ['query'],
        properties: {
          query: { type: 'string', description: 'Natural language question or keyword query' },
          limit: { type: 'integer', default: 5, minimum: 1, maximum: 12 },
        },
      },
    },
    {
      name: 'read_page',
      description: 'Read a canonical Knowledge page in full Markdown along with its verified claims, sources, and outgoing/incoming graph relations.',
      requiredScope: 'knowledge:read',
      inputSchema: {
        type: 'object',
        required: ['pageIdOrTitle'],
        properties: {
          pageIdOrTitle: { type: 'string', description: 'Knowledge page ID, slug, or exact title' },
        },
      },
    },
    {
      name: 'list_collections',
      description: 'Inspect all registered System, Domain, and Custom runtime collections and their manifest schemas.',
      requiredScope: 'collections:read',
      inputSchema: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['all', 'system', 'domain', 'custom'] },
        },
      },
    },
    {
      name: 'query_collection',
      description: 'Query any policy-permitted collection with full-text search and pagination.',
      requiredScope: 'collections:read',
      inputSchema: {
        type: 'object',
        required: ['collection'],
        properties: {
          collection: { type: 'string', enum: queryableCollections },
          q: { type: 'string', description: 'Optional search filter' },
          limit: { type: 'integer', default: 20, minimum: 1, maximum: 50 },
        },
      },
    },
    {
      name: 'propose_diff',
      description:
        'Stage a human-reviewed Markdown diff proposal in Agent Approvals. External agents NEVER overwrite canonical Knowledge directly.',
      requiredScope: 'agent_approvals:create',
      inputSchema: {
        type: 'object',
        required: ['targetKnowledgeId', 'title', 'proposedMarkdown', 'rationale'],
        properties: {
          targetKnowledgeId: { type: 'string', description: 'Target canonical Knowledge page ID' },
          title: { type: 'string', description: 'Concise proposal title' },
          proposedMarkdown: { type: 'string', description: 'Markdown section to append or propose' },
          rationale: { type: 'string', description: 'Evidence-backed justification' },
        },
      },
    },
  ];
}
