import { NextRequest, NextResponse } from 'next/server'
import parseLLMJson from '@/utils/jsonParser'

const LYZR_API_URL = 'https://agent-prod.studio.lyzr.ai/v3/inference/chat/'
const LYZR_API_KEY = process.env.LYZR_API_KEY

export async function POST(request: NextRequest) {
  try {
    if (!LYZR_API_KEY) {
      return NextResponse.json(
        {
          success: false,
          error: 'LYZR_API_KEY not configured in .env.local',
        },
        { status: 500 }
      )
    }

    const body = await request.json()
    const { message, agent_id, user_id, session_id, conversation_history } = body

    if (!message || !agent_id) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required fields: message and agent_id are required',
        },
        { status: 400 }
      )
    }

    // Build the final message with conversation context
    let finalMessage = message
    if (conversation_history && Array.isArray(conversation_history) && conversation_history.length > 0) {
      // Build context from previous messages
      const context = conversation_history
        .slice(-10) // Last 10 messages for context
        .map((msg: any) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
        .join('\n')

      finalMessage = `${context}\n\nUser: ${message}`
    }

    const payload: Record<string, any> = {
      user_id: user_id || `user-${Date.now()}`,
      agent_id,
      session_id: session_id || `session-${Date.now()}`,
      message: finalMessage,
    }

    const response = await fetch(LYZR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': LYZR_API_KEY,
      },
      body: JSON.stringify(payload),
    })

    if (response.ok) {
      const data = await response.json()

      let parsedResponse = data.response

      if (typeof data.response === 'string') {
        try {
          let cleaned = data.response
          cleaned = cleaned.replace(/\\n/g, '\n')
          cleaned = cleaned.replace(/\\r/g, '\r')
          cleaned = cleaned.replace(/\\t/g, '\t')
          cleaned = cleaned.replace(/^```(?:json|JSON)?\s*\n?/gm, '')
          cleaned = cleaned.replace(/\n?```\s*$/gm, '')
          cleaned = cleaned.trim()

          try {
            const directParse = JSON.parse(cleaned)
            if (directParse && typeof directParse === 'object') {
              parsedResponse = directParse
            }
          } catch (directError) {
            const parsed = parseLLMJson(cleaned, {
              attemptFix: true,
              maxBlocks: 5,
              preferFirst: true,
              allowPartial: false
            })

            if (parsed && typeof parsed === 'object') {
              parsedResponse = parsed
            } else {
              const jsonMatch = cleaned.match(/\{[\s\S]*\}|\[[\s\S]*\]/)
              if (jsonMatch) {
                try {
                  const extracted = JSON.parse(jsonMatch[0])
                  if (extracted && typeof extracted === 'object') {
                    parsedResponse = extracted
                  }
                } catch (extractError) {
                  const lastResort = parseLLMJson(jsonMatch[0], { attemptFix: true })
                  if (lastResort && typeof lastResort === 'object') {
                    parsedResponse = lastResort
                  }
                }
              }
            }
          }
        } catch (e) {
          console.error('Error during JSON parsing:', e)
        }
      } else if (typeof data.response === 'object' && data.response !== null) {
        parsedResponse = data.response
      }

      return NextResponse.json({
        success: true,
        response: parsedResponse,
        raw_response: data.response,
        agent_id,
        user_id,
        session_id,
        timestamp: new Date().toISOString(),
      })
    } else {
      const errorText = await response.text()
      return NextResponse.json(
        {
          success: false,
          error: `API returned status ${response.status}`,
          details: errorText,
        },
        { status: response.status }
      )
    }
  } catch (error) {
    console.error('Chat API error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}
