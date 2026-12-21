import { NextRequest } from 'next/server'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { inputs, outputs, descriptions, type Tool } from '../../src/tools'
import { execute } from '../../src/commerce'
import { identify } from '../../src/db'
import { failure, origin, reason, body } from '../../src/http'
export const runtime = 'nodejs'
export async function POST(req: NextRequest) {
  try {
    origin(req)
    const owner = await identify(
      req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] ?? '',
    )
    const parsedBody = await body(req, 131072)
    const server = new McpServer({ name: 'twiggy-genie', version: '1.0.0' })
    for (const name of Object.keys(inputs) as Tool[]) {
      server.registerTool(
        name,
        { description: descriptions[name], inputSchema: inputs[name], outputSchema: outputs[name] },
        async (args: unknown) => {
          try {
            const result = await execute(owner, name, args)
            return {
              content: [{ type: 'text' as const, text: JSON.stringify(result) }],
              structuredContent: result,
            }
          } catch (e) {
            return { isError: true, content: [{ type: 'text' as const, text: reason(e) }] }
          }
        },
      )
    }
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    await server.connect(transport)
    try {
      return await transport.handleRequest(req, { parsedBody })
    } finally {
      await server.close()
    }
  } catch (e) {
    return failure(e)
  }
}
export const GET = () => new Response(null, { status: 405, headers: { Allow: 'POST' } })
export const DELETE = GET
