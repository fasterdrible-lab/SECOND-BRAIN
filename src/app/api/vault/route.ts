import { listVaultFiles } from "@/lib/vault";
import { NextResponse } from "next/server";

export async function GET() {
  const files = listVaultFiles();
  return NextResponse.json({ files });
}
