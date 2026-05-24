import { NextResponse } from 'next/server'
import { getDefaultProviderId, getProviderStatuses } from '@/lib/aiProviders'

export const runtime = 'nodejs'

export async function GET() {
  return NextResponse.json({
    providers: getProviderStatuses(),
    selectedProvider: getDefaultProviderId(),
  })
}
