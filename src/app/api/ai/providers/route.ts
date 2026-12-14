import { NextResponse } from 'next/server'
import { getDefaultProviderId, getProviderStatuses } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'

export const runtime = 'nodejs'

export async function GET() {
  const env = await getAiEnv()
  return NextResponse.json({
    providers: getProviderStatuses(env),
    selectedProvider: getDefaultProviderId(env),
  })
}
